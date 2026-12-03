import React from 'react';
import PropTypes from 'prop-types';
import withStyles from '@material-ui/core/styles/withStyles';
import {ipcRenderer} from '../../../DesktopBridge';
import {Button, Dialog, DialogActions, DialogContent, DialogTitle, Grid, Typography} from '@material-ui/core';
import app from 'app';

const styles = theme => ({
    cancel: {
        marginTop: theme.spacing(-1),
        marginBottom: theme.spacing(1),
        color: app.button.cancel.color,
        backgroundColor: app.button.cancel.backgroundColor
    },
    select: {
        marginTop: theme.spacing(-1),
        marginBottom: theme.spacing(1),
        color: app.button.save.color,
        backgroundColor: app.button.save.backgroundColor
    },
    cncList: {
        width: "100%",
    },
    switch: {
        // marginLeft: -2 * theme.spacing(1),
        color: 'white'
    }
});

function CNCChooser(props) {
    const { classes, disabled } = props;
    const [open, setOpen] = React.useState(false);
    const [availableCNCs, setAvailableCNCs] = React.useState(null);
    const [selectedCNC, setSelectedCNC] = React.useState('');
    const selectedMill = availableCNCs?.[selectedCNC];

    function handleSelect() {
        if (!selectedMill) return;
        ipcRenderer.send("CNC::ChooseCNC", selectedMill.path, selectedMill.serial_number);

        setOpen(false);
    }

    function handleClickOpen(event) {

        ipcRenderer.once("CNC::GetAvailableCNCsResponse", (event, available) => {

            setAvailableCNCs(available);
            const current = available.findIndex(mill => mill.selected);
            if (available.length === 1) {
                setSelectedCNC('0');
            } else {
                setSelectedCNC(current === -1 ? '' : String(current));
            }
            setOpen(true);
        });
        ipcRenderer.send("CNC::GetAvailableCNCs");
    }

    function handleClose(event) {
        setOpen(false);
    }

    function handleSelectCNC(event) {
        setSelectedCNC(event.target.value);
    }

    function getCNCOptions() {
        if (availableCNCs != null) {
            const options = availableCNCs.map((cnc, index) => {
                return (<option key={cnc.path} value={String(index)}>{cnc.path}</option>);
            });

            return options;
        }

        return null;
    }

    function getSwitchButton() {
        if (!disabled) {
            return (
                <Button color="secondary" onClick={handleClickOpen} className={classes.switch}>(<span style={{ textDecoration: 'underline' }}>Select</span>)</Button>
			);
		}

		return null;
	}

    return (
        <React.Fragment>
            {getSwitchButton()}

            <Dialog
                open={open}
                aria-labelledby="form-dialog-title"
                maxWidth="sm"
                fullWidth
                PaperProps={{style: {overflow:'hidden'}}}
            >
                <DialogTitle>
                    <center>
                        {app.chooser.title}
                    </center>
                </DialogTitle>
                <DialogContent>
                    <Typography>{app.chooser.select}</Typography>
                    <select size="5" onChange={handleSelectCNC} className={classes.cncList} value={selectedCNC}>
                        {availableCNCs?.length > 1 && <option value="" disabled>Choose a mill</option>}
                        {getCNCOptions()}
                    </select>
                    <br />
                </DialogContent>
                <DialogActions>
                    <Grid container spacing={8} justify="center">
                        <Grid item xs={3}>
                            <Button
                                variant="contained"
                                className={classes.cancel}
                                onClick={handleClose}
                                fullWidth
                            >
                                CANCEL
                            </Button>
                        </Grid>
                        <Grid item xs={3}>
                            <Button
                                variant="contained"
                                className={classes.select}
                                onClick={handleSelect}
                                disabled={!selectedMill}
                                fullWidth
                            >
                                SELECT
                            </Button>
                        </Grid>
                    </Grid>
                </DialogActions>
            </Dialog>
        </React.Fragment>
    );
}

CNCChooser.propTypes = {
    classes: PropTypes.object.isRequired,
	disabled: PropTypes.bool.isRequired
};

export default withStyles(styles)(CNCChooser);
